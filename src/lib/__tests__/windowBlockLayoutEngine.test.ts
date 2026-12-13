import { describe, expect, it } from "vitest";
import { layoutWindowBlocks } from "../windowBlockLayoutEngine";

// 1px per minute from 08:00, so pixel math is easy to read.
const linearToPx = (minutes: number) => minutes - 8 * 60;

const base = {
  windowStart: "08:00",
  windowEnd: "12:00",
  toPx: linearToPx,
  originOffsetPx: 0,
  innerHeightPx: 240,
  minBlockHeightPx: 14,
  insetPx: 1,
};

describe("layoutWindowBlocks", () => {
  it("places blocks proportionally to their time inside the window", () => {
    const layout = layoutWindowBlocks({
      ...base,
      blocks: [
        { id: "a", startTime: "08:00", endTime: "09:00" },
        { id: "b", startTime: "10:00", endTime: "10:30" },
      ],
    });
    expect(layout.blocks).toEqual([
      expect.objectContaining({ id: "a", top: 1, height: 58, lane: 0, laneCount: 1, size: "full" }),
      expect.objectContaining({ id: "b", top: 121, height: 28, lane: 0, laneCount: 1, size: "row" }),
    ]);
  });

  it("subtracts the window origin offset and follows a non-linear axis", () => {
    // Collapsed axis: 08:00–09:00 is 18px tall, the rest 68px per hour.
    const toPx = (minutes: number) =>
      minutes <= 540 ? ((minutes - 480) / 60) * 18 : 18 + ((minutes - 540) / 60) * 68;
    const layout = layoutWindowBlocks({
      ...base,
      toPx,
      originOffsetPx: 3,
      innerHeightPx: 200,
      blocks: [{ id: "a", startTime: "09:00", endTime: "10:00" }],
    });
    expect(layout.blocks[0]).toMatchObject({ top: 16, height: 66 });
  });

  it("clips blocks to the window and enforces a minimum height", () => {
    const layout = layoutWindowBlocks({
      ...base,
      blocks: [
        { id: "early", startTime: "07:30", endTime: "08:20" },
        { id: "short", startTime: "11:00", endTime: "11:05" },
      ],
    });
    expect(layout.blocks[0]).toMatchObject({ id: "early", top: 1, height: 18, startMinutes: 480 });
    expect(layout.blocks[1]).toMatchObject({ id: "short", height: 14, size: "tiny" });
  });

  it("keeps a block that ends at the window bottom inside the window", () => {
    const layout = layoutWindowBlocks({
      ...base,
      blocks: [{ id: "last", startTime: "11:55", endTime: "12:00" }],
    });
    const [block] = layout.blocks;
    expect(block.top + block.height).toBeLessThanOrEqual(240);
    expect(block.height).toBe(14);
  });

  it("drops blocks fully outside the window", () => {
    const layout = layoutWindowBlocks({
      ...base,
      blocks: [{ id: "out", startTime: "13:00", endTime: "14:00" }],
    });
    expect(layout.blocks).toHaveLength(0);
    expect(layout.gaps).toEqual([{ top: 0, height: 240, minutes: 240 }]);
  });

  it("splits overlapping blocks into side-by-side lanes", () => {
    const layout = layoutWindowBlocks({
      ...base,
      blocks: [
        { id: "a", startTime: "08:00", endTime: "09:30" },
        { id: "b", startTime: "09:00", endTime: "10:00" },
        { id: "c", startTime: "09:30", endTime: "10:00" },
        { id: "d", startTime: "11:00", endTime: "12:00" },
      ],
    });
    const byId = Object.fromEntries(layout.blocks.map((b) => [b.id, b]));
    expect(byId.a).toMatchObject({ lane: 0, laneCount: 2 });
    expect(byId.b).toMatchObject({ lane: 1, laneCount: 2 });
    expect(byId.c).toMatchObject({ lane: 0, laneCount: 2 });
    expect(byId.d).toMatchObject({ lane: 0, laneCount: 1 });
  });

  it("reports the free gaps between blocks in minutes and pixels", () => {
    const layout = layoutWindowBlocks({
      ...base,
      blocks: [
        { id: "a", startTime: "09:00", endTime: "10:00" },
        { id: "b", startTime: "09:30", endTime: "10:30" },
      ],
    });
    expect(layout.gaps).toEqual([
      { top: 0, height: 60, minutes: 60 },
      { top: 150, height: 90, minutes: 90 },
    ]);
  });

  it("returns no gaps when the window is fully planned", () => {
    const layout = layoutWindowBlocks({
      ...base,
      blocks: [{ id: "a", startTime: "08:00", endTime: "12:00" }],
    });
    expect(layout.gaps).toEqual([]);
    expect(layout.blocks[0]).toMatchObject({ top: 1, height: 238, size: "full" });
  });
});
