/** Editable checkout wording (cart section `texts` keys) and the default for each. */
export const CHECKOUT_COPY = {
  payHeading: "How would you like to pay?",
  reserveHeading: "Pay to reserve your order",
  pickupHeading: "Place your pre-order",
  payAtPickupNote: "No payment now. Pay {amount} when you collect.",
  payAtPickupButton: "Place order, pay at pickup",
  payCash: "Pay cash",
  cardButton: "Checkout via credit card or these options:",
  noPayment: "No payment methods are available at this stand right now.",
  backToCart: "Back to cart",
  backFromCard: "Back to payment options",
  nameLabel: "Your name",
  emailLabel: "Email",
  phoneLabel: "Phone (optional)",
  smsMarketingOptInLabel:
    "Text me offers and updates (optional). Reply STOP anytime.",
  deliveryHeading: "Delivery address",
  streetLabel: "Street address",
  suburbLabel: "Suburb",
  postcodeLabel: "Postcode",
  deliveryNotesLabel: "Delivery notes (optional)",
} as const;

export type CheckoutCopyKey = keyof typeof CHECKOUT_COPY;
