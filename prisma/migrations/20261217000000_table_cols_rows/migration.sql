-- Replace the square `size` with independent column and row counts.
-- Existing tables keep their board shape: cols = rows = size.

-- Expand
ALTER TABLE "table" ADD COLUMN "cols" INTEGER NOT NULL DEFAULT 12;
ALTER TABLE "table" ADD COLUMN "rows" INTEGER NOT NULL DEFAULT 12;

-- Backfill
UPDATE "table" SET "cols" = "size", "rows" = "size";

-- Contract
ALTER TABLE "table" DROP COLUMN "size";
