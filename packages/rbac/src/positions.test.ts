import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { getPositionRank, POSITION_PRESETS } from "./positions.ts";

describe("getPositionRank", () => {
  it("assigns rank 3 to Lead-tier executive and faculty lead positions", () => {
    for (const pos of [
      "Lead",
      "President",
      "Secretary",
      "Club Secretary",
      "Professor in Charge",
      "  president  ",
      "CLUB SECRETARY",
    ]) {
      assert.equal(getPositionRank(pos), 3, `Expected rank 3 for "${pos}"`);
    }
  });

  it("assigns rank 2 to Co-Lead-tier deputy and administrative positions", () => {
    for (const pos of [
      "Co-Lead",
      "CoLead",
      "Vice President",
      "Joint Secretary",
      "Treasurer",
      "Coordinator",
      "Co-Coordinator",
      "Co PI Patna",
      "Co PI Bihta",
      " vice president ",
    ]) {
      assert.equal(getPositionRank(pos), 2, `Expected rank 2 for "${pos}"`);
    }
  });

  it("assigns rank 1 to Member, Faculty Mentor, empty, and unknown positions", () => {
    for (const pos of ["Member", "Faculty Mentor", "", null, undefined, "Volunteer"]) {
      assert.equal(getPositionRank(pos), 1, `Expected rank 1 for "${String(pos)}"`);
    }
  });

  it("ranks President and Secretary above Vice President and Treasurer", () => {
    assert.ok(getPositionRank("President") > getPositionRank("Vice President"));
    assert.ok(getPositionRank("Secretary") > getPositionRank("Joint Secretary"));
    assert.ok(getPositionRank("Club Secretary") > getPositionRank("Treasurer"));
    assert.ok(getPositionRank("Treasurer") > getPositionRank("Member"));
  });

  it("gives Faculty Team exactly 4 designations", () => {
    assert.deepEqual(POSITION_PRESETS.FACULTY, [
      "Professor in Charge",
      "Co PI Patna",
      "Co PI Bihta",
      "Faculty Mentor",
    ]);
  });

  it("covers all preset positions with valid ranks", () => {
    for (const presets of Object.values(POSITION_PRESETS)) {
      for (const pos of presets) {
        const rank = getPositionRank(pos);
        assert.ok(rank >= 1 && rank <= 3, `Preset "${pos}" has invalid rank ${rank}`);
      }
    }
  });
});
