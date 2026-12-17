-- Backfill: map the dense order to a sparse 12-column grid, row-major.
-- Deterministic and collision-free while (tableId, position) is still unique.
UPDATE "book" SET "col" = "position" % 12, "row" = "position" / 12;
