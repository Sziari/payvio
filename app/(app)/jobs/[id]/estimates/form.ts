import { centsToInput } from "@/lib/money";
import { estimateFormat, type Estimate, type EstimateRow } from "@/lib/estimates";
import type { EstimateForm } from "./actions";

export function rowsToForm(rows: EstimateRow[]): EstimateForm["rows"] {
  return rows.map((r) =>
    r.type === "item"
      ? { type: "item", description: r.description, unitCost: centsToInput(r.unitCostCents), quantity: String(r.quantity), unit: r.unit ?? "ea", markup: String(r.markupPercent), percent: "" }
      : r.type === "fee"
        ? { type: "fee", description: r.description, unitCost: "", quantity: "", unit: "", markup: "", percent: String(r.percent) }
        : { type: "group", description: r.description, unitCost: "", quantity: "", unit: "", markup: "", percent: "" },
  );
}

export function estimateToForm(e: Estimate): EstimateForm {
  return {
    name: e.name,
    rows: rowsToForm(e.rows),
    paymentEnabled: !!e.paymentSchedule,
    payments: (e.paymentSchedule ?? []).map((p) => ({ description: p.description, percent: String(p.percent) })),
    summaryEnabled: !!e.summary,
    summary: e.summary ?? "",
    termsEnabled: !!e.terms,
    terms: e.terms ?? "",
    coverPage: e.coverPage,
    requireSignature: e.requireSignature,
    expiresEnabled: !!e.expiresOn,
    expiresOn: e.expiresOn ?? "",
    format: estimateFormat(e.format),
  };
}
