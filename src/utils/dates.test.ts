import { describe, expect, it } from "vitest";

import { formatDate } from "./dates";

describe("formatDate", () => {
  it("renders en-GB short-month output in UTC", () => {
    expect(formatDate(new Date("2025-03-09T12:00:00Z"))).toBe("9 Mar 2025");
  });

  it("pins UTC day boundaries — the date never shifts with the runtime timezone", () => {
    // These instants fall on a different calendar day in most non-UTC
    // offsets; the explicit timeZone: "UTC" option must keep them stable.
    expect(formatDate(new Date("2024-12-31T23:59:59Z"))).toBe("31 Dec 2024");
    expect(formatDate(new Date("2024-01-01T00:00:00Z"))).toBe("1 Jan 2024");
  });

  it("stays stable when the process timezone differs from UTC", () => {
    const originalTz = process.env.TZ;
    process.env.TZ = "America/Los_Angeles";
    try {
      // 2025-03-09T00:30:00Z is 8 Mar in LA but 9 Mar in UTC.
      expect(formatDate(new Date("2025-03-09T00:30:00Z"))).toBe("9 Mar 2025");
    } finally {
      if (originalTz === undefined) {
        delete process.env.TZ;
      } else {
        process.env.TZ = originalTz;
      }
    }
  });
});
