// Choices shown when adding a client. Edit this list to add or rename client types.
export const clientTypes = [
  "General contractor",
  "Homeowner",
  "Property manager",
  "Developer / owner",
  "Business",
  "Public agency",
  "Other",
] as const;

export const defaultClientType: (typeof clientTypes)[number] = "General contractor";
