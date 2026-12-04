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
        <div className="surface-card rounded-3xl p-5">
          <p className="text-xs font-semibold text-muted">
            Total group commitments
          </p>
          <p className="num mt-1.5 text-2xl font-extrabold tracking-tight text-ink">
            {formatPeso(totalTarget)}
          </p>
        </div>
        <div className="surface-card rounded-3xl p-5">
          <p className="text-xs font-semibold text-muted">Paid so far</p>
          <p className="num mt-1.5 text-2xl font-extrabold tracking-tight text-emerald-500">
            {formatPeso(totalPaid)}
          </p>
        </div>
        <div className="surface-card rounded-3xl p-5">
          <p className="text-xs font-semibold text-muted">
            Remaining balance owed
          </p>
          <p
            className={`num mt-1.5 text-2xl font-extrabold tracking-tight ${
              totalRemaining > 0 ? "text-tangerine" : "text-emerald-500"
            }`}
          >
            {formatPeso(totalRemaining)}
          </p>
        </div>
      </div>

      <div className="surface-card rounded-3xl p-5 sm:p-6">
        <div className="mb-5 flex items-center justify-between">
          <div>
            <h3 className="text-base font-bold text-ink">
              Group project obligations
            </h3>
            <p className="text-xs text-muted">
              Paying from here deducts from your personal wallet and credits the
              group treasury atomically.
            </p>
          </div>
        </div>

        {obligations.length === 0 ? (
          <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-line py-16 text-center">
            <Users className="mb-3 h-8 w-8 text-subtle" />
            <p className="text-sm font-bold text-ink">
              You haven&apos;t joined any group projects yet
            </p>
            <p className="mt-1 max-w-xs text-xs text-muted">
              Create a project workspace or join a team using their 6-character
              invite code.
            </p>
            <button
              type="button"
              onClick={onCreateOrJoinGroup}
              className="mt-4 rounded-2xl bg-brand-600 px-4 py-2.5 text-xs font-bold text-white hover:bg-brand-700"
            >
              Create or join a group
            </button>
          </div>
        ) : (
          <>
            {/* Mobile App Cards */}
            <div className="space-y-3 sm:hidden">
              {obligations.map((o) => (
                <div
                  key={o.groupId}
                  className="rounded-2xl bg-elevated/60 p-4 space-y-3"
                >
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <button
                        type="button"
                        onClick={() => onOpenGroup(o.groupId)}
                        className="text-left text-sm font-bold text-ink hover:text-periwinkle"
                      >
                        {o.groupName}
                      </button>
                      <p className="mt-0.5 text-xs text-muted capitalize">
                        {o.role} ·{" "}
                        {o.splitMode === "fixed_periodic"
                          ? "Fixed due"
                          : "Equal goal share"}
                      </p>
                    </div>
                    {o.remaining > 0 ? (
                      <span className="num rounded-full bg-tangerine/15 px-2.5 py-1 text-xs font-bold text-tangerine">
                        {formatPeso(o.remaining, 0)} due
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1 rounded-full bg-mint/15 px-2.5 py-1 text-xs font-bold text-emerald-500">
                        <CheckCircle2 className="h-3.5 w-3.5" />
                        Settled
                      </span>
                    )}
                  </div>

                  <div className="flex items-center justify-between border-t border-line pt-3">
                    <div className="text-xs text-muted">
                      Paid{" "}
                      <span className="num font-bold text-emerald-500">
                        {formatPeso(o.verifiedPaid, 0)}
                      </span>{" "}
                      of{" "}
                      <span className="num font-semibold text-ink">
                        {formatPeso(o.targetShare, 0)}
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={() =>
                        onPayNow(
                          o.groupId,
                          o.remaining > 0 ? o.remaining : 100
                        )
                      }
                      className="inline-flex items-center gap-1.5 rounded-xl bg-brand-600 px-3.5 py-2 text-xs font-bold text-white"
                    >
                      <ArrowRightLeft className="h-3.5 w-3.5" />
                      Pay now
                    </button>
                  </div>
                </div>
              ))}
            </div>

            {/* Desktop Table */}
            <div className="hidden overflow-x-auto sm:block">
              <table className="w-full text-left">
                <thead>
                  <tr className="border-b border-line text-xs font-semibold text-muted">
                    <th className="pb-3 pr-4">Project</th>
                    <th className="pb-3 pr-4 text-right">Target share</th>
                    <th className="pb-3 pr-4 text-right">Paid</th>
                    <th className="pb-3 pr-4 text-right">Remaining</th>
                    <th className="pb-3 pl-4 text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-line text-sm">
                  {obligations.map((o) => (
                    <tr
                      key={o.groupId}
                      className="transition-colors hover:bg-elevated/50"
                    >
                      <td className="py-4 pr-4">
                        <button
                          type="button"
                          onClick={() => onOpenGroup(o.groupId)}
                          className="text-left font-bold text-ink hover:text-periwinkle"
                        >
                          {o.groupName}
                        </button>
                        <div className="mt-0.5 flex items-center gap-2 text-xs text-muted">
                          <span className="capitalize">{o.role}</span>
                          <span>·</span>
                          <span>
                            {o.splitMode === "fixed_periodic"
                              ? "Fixed due"
                              : "Equal goal share"}
                          </span>
                        </div>
                      </td>
                      <td className="num whitespace-nowrap py-4 pr-4 text-right font-semibold text-muted">
                        {formatPeso(o.targetShare)}
                      </td>
                      <td className="num whitespace-nowrap py-4 pr-4 text-right">
                        <div className="font-bold text-emerald-500">
                          {formatPeso(o.verifiedPaid)}
                        </div>
                        {o.pendingPaid > 0 && (
                          <div className="inline-flex items-center gap-1 text-[11px] font-semibold text-tangerine">
                            <Clock className="h-3 w-3" />+{formatPeso(o.pendingPaid)}{" "}
                            pending
                          </div>
                        )}
                      </td>
                      <td className="num whitespace-nowrap py-4 pr-4 text-right font-bold">
                        {o.remaining > 0 ? (
                          <span className="text-tangerine">
                            {formatPeso(o.remaining)}
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 text-emerald-500">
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
                          className="inline-flex items-center gap-1.5 rounded-xl bg-brand-600 px-3.5 py-2 text-xs font-bold text-white transition-colors hover:bg-brand-700"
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
          </>
        )}
      </div>
    </div>
  );
}
