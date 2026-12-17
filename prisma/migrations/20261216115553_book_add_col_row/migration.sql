-- Expand: nullable cell coordinates alongside the existing position column.
ALTER TABLE "book" ADD COLUMN "col" INTEGER;
ALTER TABLE "book" ADD COLUMN "row" INTEGER;
