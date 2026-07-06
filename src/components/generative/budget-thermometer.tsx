"use client";

import { formatCurrency } from "@/lib/utils";

export function BudgetThermometer({
  memberBudgets,
}: {
  memberBudgets: Array<{ name: string; cents: number | null }>;
}) {
  const totalGroupBudget = memberBudgets.reduce(
    (sum, m) => sum + (m.cents ?? 0),
    0,
  );

  return (
    <div className="space-y-3 rounded-lg border p-4">
      <div className="flex items-center justify-between text-sm">
        <span className="font-medium">Group budget</span>
        <span className="font-semibold text-zinc-900">
          {totalGroupBudget > 0 ? formatCurrency(totalGroupBudget) : "—"}
        </span>
      </div>
      <div className="space-y-1 border-t pt-3">
        {memberBudgets.map((m) => (
          <div key={m.name} className="flex justify-between text-xs text-zinc-600">
            <span>{m.name}</span>
            <span>{m.cents ? formatCurrency(m.cents) : "Not set"}</span>
          </div>
        ))}
      </div>
    </div>
  );
}
