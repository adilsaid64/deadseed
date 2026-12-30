import type { Limits } from "./limits";

/** Emails a warning about the whole AWS account's spending, not only this game's. */
export function createBudgetAlert({ monthlyBudgetInDollars }: Limits): void {
  // A secret because the repo is no place for someone's email address.
  const email = new sst.Secret("AlertEmail");

  const alert = (notificationType: "ACTUAL" | "FORECASTED", threshold: number) => ({
    comparisonOperator: "GREATER_THAN",
    notificationType,
    threshold,
    thresholdType: "PERCENTAGE",
    subscriberEmailAddresses: [email.value],
  });

  new aws.budgets.Budget("Budget", {
    budgetType: "COST",
    timeUnit: "MONTHLY",
    limitAmount: String(monthlyBudgetInDollars),
    limitUnit: "USD",
    notifications: [alert("ACTUAL", 50), alert("ACTUAL", 100), alert("FORECASTED", 100)],
  });
}
