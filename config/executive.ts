// Executive dashboard settings. Change targets and section order here.
export const executiveConfig = {
  /** Gross margin a job should earn. Below this it's flagged yellow; costs above billing are red. */
  targetMarginPercent: 20,
  /** Months shown in the trend charts. */
  trendMonths: 6,
  /** Change orders waiting longer than this many days are flagged. */
  staleChangeOrderDays: 7,
  /** Estimates expiring within this many days are flagged. */
  estimateExpiryWarningDays: 7,
  /** Section order for each view. CFO = money first; CEO = jobs and growth first. */
  views: {
    cfo: { label: "CFO view", sections: ["cash", "money", "jobs", "pipeline", "trends"] },
    ceo: { label: "CEO view", sections: ["jobs", "pipeline", "cash", "trends", "money"] },
  },
} as const;

export type ExecutiveSection = "cash" | "money" | "jobs" | "pipeline" | "trends";
export type ExecutiveView = keyof typeof executiveConfig.views;
