import React from "react";
import { ArrowRightLeft, CheckCircle2, Clock, Users } from "lucide-react";
import { formatPeso } from "../ui";
import type { GroupObligation } from "../../types";

export function WalletObligationsTab({
  obligations,
  onPayNow,
  onOpenGroup,
  onCreateOrJoinGroup,
}: {
  obligations: GroupObligation[];
  onPayNow: (groupId: number, amount: number) => void;
  onOpenGroup: (groupId: number) => void;
  onCreateOrJoinGroup: () => void;
}) {
  const totalTarget = obligations.reduce((s, o) => s + o.targetShare, 0);
  const totalPaid = obligations.reduce(
    (s, o) => s + o.verifiedPaid + o.pendingPaid,
    0
  );
  const totalRemaining = obligations.reduce((s, o) => s + o.remaining, 0);

  return (
    <div className="space-y-6">
      <div className="grid gap-4 sm:grid-cols-3">
        <div className="surface-card rounded-2xl p-5">
          <p className="text-xs font-medium text-slate-500">
            Total group commitments
          </p>
          <p className="num mt-1 font-mono text-xl font-semibold text-slate-900">
            {formatPeso(totalTarget)}
          </p>
        </div>
        <div className="surface-card rounded-2xl p-5">
          <p className="text-xs font-medium text-slate-500">Paid so far</p>
          <p className="num mt-1 font-mono text-xl font-semibold text-emerald-700">
            {formatPeso(totalPaid)}
          </p>
        </div>
        <div className="surface-card rounded-2xl p-5">
          <p className="text-xs font-medium text-slate-500">
            Remaining balance owed
          </p>
          <p
            className={`num mt-1 font-mono text-xl font-semibold ${
              totalRemaining > 0 ? "text-amber-600" : "text-emerald-700"
            }`}
          >
            {formatPeso(totalRemaining)}
          </p>
        </div>
      </div>

      <div className="surface-card rounded-2xl p-6">
        <div className="mb-5 flex items-center justify-between">
          <div>
            <h3 className="text-base font-semibold text-slate-900">
              Group project obligations
            </h3>
            <p className="text-xs text-slate-500">
              Paying from here deducts from your personal wallet and credits the
              group treasury atomically.
            </p>
          </div>
        </div>

        {obligations.length === 0 ? (
          <div className="flex flex-col items-center justify-center rounded-xl border border-dashed border-slate-200 py-16 text-center">
            <Users className="mb-3 h-8 w-8 text-slate-300" />
            <p className="text-sm font-medium text-slate-700">
              You haven&apos;t joined any group projects yet
            </p>
            <p className="mt-1 text-xs text-slate-500">
              Create a project workspace or join a team using their 6-character
              invite code.
            </p>
            <button
              type="button"
              onClick={onCreateOrJoinGroup}
              className="mt-4 rounded-xl bg-indigo-600 px-4 py-2 text-xs font-semibold text-white hover:bg-indigo-700"
            >
              Create or join a group
            </button>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left">
              <thead>
                <tr className="border-b border-slate-200 text-xs font-medium text-slate-500">
                  <th className="pb-3 pr-4">Project</th>
                  <th className="pb-3 pr-4 text-right">Target share</th>
                  <th className="pb-3 pr-4 text-right">Paid</th>
                  <th className="pb-3 pr-4 text-right">Remaining</th>
                  <th className="pb-3 pl-4 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-sm">
                {obligations.map((o) => (
                  <tr
                    key={o.groupId}
                    className="transition-colors hover:bg-slate-50/70"
                  >
                    <td className="py-4 pr-4">
                      <button
                        type="button"
                        onClick={() => onOpenGroup(o.groupId)}
                        className="text-left font-semibold text-slate-900 hover:text-indigo-600"
                      >
                        {o.groupName}
                      </button>
                      <div className="mt-0.5 flex items-center gap-2 text-xs text-slate-400">
                        <span className="capitalize">{o.role}</span>
                        <span>·</span>
                        <span>
                          {o.splitMode === "fixed_periodic"
                            ? "Fixed due"
                            : "Equal goal share"}
                        </span>
                      </div>
                    </td>
                    <td className="num whitespace-nowrap py-4 pr-4 text-right font-medium text-slate-700">
                      {formatPeso(o.targetShare)}
                    </td>
                    <td className="num whitespace-nowrap py-4 pr-4 text-right">
                      <div className="font-semibold text-emerald-700">
                        {formatPeso(o.verifiedPaid)}
                      </div>
                      {o.pendingPaid > 0 && (
                        <div className="inline-flex items-center gap-1 text-[11px] font-medium text-amber-600">
                          <Clock className="h-3 w-3" />+{formatPeso(o.pendingPaid)}{" "}
                          pending
                        </div>
                      )}
                    </td>
                    <td className="num whitespace-nowrap py-4 pr-4 text-right font-semibold">
                      {o.remaining > 0 ? (
                        <span className="text-amber-700">
                          {formatPeso(o.remaining)}
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 text-emerald-700">
                          <CheckCircle2 className="h-4 w-4" />
                          Settled
                        </span>
                      )}
                    </td>
                    <td className="whitespace-nowrap py-4 pl-4 text-right">
                      <button
                        type="button"
                        onClick={() =>
                          onPayNow(
                            o.groupId,
                            o.remaining > 0 ? o.remaining : 100
                          )
                        }
                        className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 px-3.5 py-2 text-xs font-semibold text-white transition-colors hover:bg-indigo-700"
                      >
                        <ArrowRightLeft className="h-3.5 w-3.5" />
                        Pay now
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
