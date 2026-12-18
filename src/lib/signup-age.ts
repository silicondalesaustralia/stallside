/** Server-side COPPA gate: signup forms must post ageConfirmed=1. */
export function requireAgeConfirmed(formData: FormData): void {
  if (formData.get("ageConfirmed") !== "1") {
    throw new Error("Confirm you are 18 or older to create an account.");
  }
}
