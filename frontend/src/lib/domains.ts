export const domains = [
  { id: "brokerage", label: "Brokerage support", active: true },
  { id: "ecommerce", label: "E-commerce refunds", active: false },
  { id: "insurance", label: "Insurance claims", active: false },
] as const; // This list will later come from an API.
