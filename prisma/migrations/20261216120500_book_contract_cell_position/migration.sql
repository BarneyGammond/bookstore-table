-- Contract: cells become the only source of position.
ALTER TABLE "book" ALTER COLUMN "col" SET NOT NULL;
ALTER TABLE "book" ALTER COLUMN "row" SET NOT NULL;
CREATE UNIQUE INDEX "book_tableId_col_row_key" ON "book"("tableId", "col", "row");
CREATE INDEX "book_tableId_row_col_idx" ON "book"("tableId", "row", "col");
DROP INDEX "book_tableId_position_idx";
ALTER TABLE "book" DROP COLUMN "position";
