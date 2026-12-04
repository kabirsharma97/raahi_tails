/** Default chart of accounts created for every property. Codes are stable identifiers used by posting rules. */
import type { AccountType, PaymentKind } from "@prisma/client";

export interface ChartAccount { code: string; name: string; type: AccountType; paymentKind?: PaymentKind }

export const CODE = {
  CASH: "1000", BANK: "1010", UPI: "1020",
  RECEIVABLE: "1100", SECURITY_DEPOSIT: "1200", PREPAID_RENT: "1210", INVENTORY: "1300",
  FIXED_ASSETS: "1400", ACCUMULATED_DEPRECIATION: "1410", GST_INPUT: "1500",
  LOANS: "2000", OTHER_FUNDING: "2050", GST_OUTPUT: "2100", GUEST_ADVANCES: "2200",
  OWNER_CAPITAL: "3000", PARTNER_CAPITAL: "3010",
  INCOME_ACCOMMODATION: "4000", INCOME_CAFE: "4100", OTHER_INCOME: "4900",
  PREOPENING_EXPENSE: "5000", RENT_EXPENSE: "5100", INTEREST_EXPENSE: "5200", DEPRECIATION_EXPENSE: "5300",
  UTILITIES_EXPENSE: "5400", REPAIRS_EXPENSE: "5410", SUPPLIES_EXPENSE: "5420", MARKETING_EXPENSE: "5430",
  SALARY_EXPENSE: "5600", COGS_FOOD: "5500", WASTAGE_EXPENSE: "5510", STOCK_VARIANCE: "5520", MISC_EXPENSE: "5900",
} as const;

export const DEFAULT_CHART: ChartAccount[] = [
  { code: CODE.CASH, name: "Cash in hand", type: "ASSET", paymentKind: "CASH" },
  { code: CODE.BANK, name: "Bank account", type: "ASSET", paymentKind: "BANK" },
  { code: CODE.UPI, name: "UPI collections", type: "ASSET", paymentKind: "UPI" },
  { code: CODE.RECEIVABLE, name: "Guest receivables (balances due)", type: "ASSET" },
  { code: CODE.SECURITY_DEPOSIT, name: "Security deposit paid (refundable)", type: "ASSET" },
  { code: CODE.PREPAID_RENT, name: "Prepaid / advance rent", type: "ASSET" },
  { code: CODE.INVENTORY, name: "Inventory", type: "ASSET" },
  { code: CODE.FIXED_ASSETS, name: "Fixed assets (at cost)", type: "ASSET" },
  { code: CODE.ACCUMULATED_DEPRECIATION, name: "Accumulated depreciation", type: "ASSET" },
  { code: CODE.GST_INPUT, name: "GST input tax credit", type: "ASSET" },
  { code: CODE.LOANS, name: "Loans payable", type: "LIABILITY" },
  { code: CODE.OTHER_FUNDING, name: "Other funding received (classify with your accountant)", type: "LIABILITY" },
  { code: CODE.GST_OUTPUT, name: "GST output tax payable", type: "LIABILITY" },
  { code: CODE.GUEST_ADVANCES, name: "Guest advances (unearned until check-out)", type: "LIABILITY" },
  { code: CODE.OWNER_CAPITAL, name: "Owner capital", type: "EQUITY" },
  { code: CODE.PARTNER_CAPITAL, name: "Partner capital", type: "EQUITY" },
  { code: CODE.INCOME_ACCOMMODATION, name: "Accommodation income", type: "INCOME" },
  { code: CODE.INCOME_CAFE, name: "Café income", type: "INCOME" },
  { code: CODE.OTHER_INCOME, name: "Other income (cancellation fees etc.)", type: "INCOME" },
  { code: CODE.PREOPENING_EXPENSE, name: "Pre-opening expenses", type: "EXPENSE" },
  { code: CODE.RENT_EXPENSE, name: "Rent expense", type: "EXPENSE" },
  { code: CODE.INTEREST_EXPENSE, name: "Loan interest (finance cost)", type: "EXPENSE" },
  { code: CODE.DEPRECIATION_EXPENSE, name: "Depreciation", type: "EXPENSE" },
  { code: CODE.UTILITIES_EXPENSE, name: "Utilities (electricity, water, internet, fuel)", type: "EXPENSE" },
  { code: CODE.REPAIRS_EXPENSE, name: "Repairs & maintenance", type: "EXPENSE" },
  { code: CODE.SUPPLIES_EXPENSE, name: "Housekeeping & operating supplies", type: "EXPENSE" },
  { code: CODE.MARKETING_EXPENSE, name: "Marketing & commissions", type: "EXPENSE" },
  { code: CODE.COGS_FOOD, name: "Cost of food & beverage sold", type: "EXPENSE" },
  { code: CODE.WASTAGE_EXPENSE, name: "Stock wastage", type: "EXPENSE" },
  { code: CODE.STOCK_VARIANCE, name: "Stock count variance", type: "EXPENSE" },
  { code: CODE.SALARY_EXPENSE, name: "Staff salaries & wages", type: "EXPENSE" },
  { code: CODE.MISC_EXPENSE, name: "Miscellaneous expense", type: "EXPENSE" },
];
