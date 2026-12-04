-- Ledger integrity, enforced by the database (not only by application code).

-- 1. Transactions and their lines are append-only. Corrections = reversal + new posting.
CREATE TRIGGER transaction_append_only
  BEFORE UPDATE OR DELETE ON "Transaction"
  FOR EACH ROW EXECUTE FUNCTION raahi_forbid_mutation();

CREATE TRIGGER transaction_line_append_only
  BEFORE UPDATE OR DELETE ON "TransactionLine"
  FOR EACH ROW EXECUTE FUNCTION raahi_forbid_mutation();

-- 2. A line is a pure debit or a pure credit with a positive amount.
ALTER TABLE "TransactionLine" ADD CONSTRAINT transaction_line_amounts
  CHECK (debit >= 0 AND credit >= 0 AND (debit = 0 OR credit = 0) AND (debit + credit) > 0);

-- 3. Every transaction must balance (sum of debits = sum of credits), checked at COMMIT
--    so all lines of a transaction can be inserted first.
CREATE OR REPLACE FUNCTION raahi_check_transaction_balanced() RETURNS trigger AS $$
DECLARE d numeric; c numeric; n int;
BEGIN
  SELECT COALESCE(SUM(debit),0), COALESCE(SUM(credit),0), COUNT(*) INTO d, c, n
    FROM "TransactionLine" WHERE "transactionId" = NEW."transactionId";
  IF d <> c OR n < 2 THEN
    RAISE EXCEPTION 'Transaction % is not balanced (debits %, credits %, lines %)', NEW."transactionId", d, c, n;
  END IF;
  RETURN NULL;
END;
$$ LANGUAGE plpgsql;

CREATE CONSTRAINT TRIGGER transaction_must_balance
  AFTER INSERT ON "TransactionLine"
  DEFERRABLE INITIALLY DEFERRED
  FOR EACH ROW EXECUTE FUNCTION raahi_check_transaction_balanced();

-- 4. Sanity ranges on user-entered values.
ALTER TABLE "CandidateScore" ADD CONSTRAINT candidate_score_range CHECK (score BETWEEN 0 AND 10);
ALTER TABLE "ScoreCriterion" ADD CONSTRAINT score_criterion_weight CHECK (weight >= 0);
ALTER TABLE "Lease" ADD CONSTRAINT lease_due_day CHECK ("rentDueDay" BETWEEN 1 AND 31);
ALTER TABLE "Lease" ADD CONSTRAINT lease_dates CHECK ("expiryDate" > "commencementDate");
ALTER TABLE "Lease" ADD CONSTRAINT lease_amounts CHECK ("monthlyRent" >= 0 AND "securityDeposit" >= 0);
ALTER TABLE "SetupExpense" ADD CONSTRAINT setup_expense_amounts CHECK ("enteredAmount" >= 0 AND gross >= 0 AND taxable >= 0);
ALTER TABLE "SetupBudgetLine" ADD CONSTRAINT budget_line_amount CHECK ("plannedAmount" >= 0);
ALTER TABLE "FundingSource" ADD CONSTRAINT funding_committed CHECK ("committedAmount" >= 0);
ALTER TABLE "FundingReceipt" ADD CONSTRAINT funding_receipt_amount CHECK (amount > 0);
ALTER TABLE "TaxRate" ADD CONSTRAINT tax_rate_range CHECK ("ratePercent" >= 0 AND "ratePercent" <= 100);
