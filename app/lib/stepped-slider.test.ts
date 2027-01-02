import { describe, expect, it } from "vitest";
import { nearestStop, stepForKey, stopPercent } from "./stepped-slider";

describe("stopPercent", () => {
	it("spaces the stops evenly from end to end", () => {
		expect([0, 1, 2, 3, 4].map((i) => stopPercent(i, 5))).toEqual([0, 25, 50, 75, 100]);
	});

	it("puts a single stop at the start", () => {
		expect(stopPercent(0, 1)).toBe(0);
	});
});

describe("nearestStop", () => {
	it("lands on the stop drawn under the pointer", () => {
		const width = 540;
		for (let i = 0; i < 10; i++) expect(nearestStop(stopPercent(i, 10) / 100 * width, width, 10)).toBe(i);
	});

	it("changes halfway between two stops", () => {
		expect(nearestStop(49, 400, 5)).toBe(0);
		expect(nearestStop(51, 400, 5)).toBe(1);
	});

	it("stays on the track when the pointer leaves it", () => {
		expect(nearestStop(-80, 400, 5)).toBe(0);
		expect(nearestStop(900, 400, 5)).toBe(4);
	});

	it("copes with a track that has no width yet", () => {
		expect(nearestStop(10, 0, 5)).toBe(0);
	});
});

describe("stepForKey", () => {
	it("moves one stop with the arrows and stops at the ends", () => {
		expect(stepForKey("ArrowRight", 2, 5)).toBe(3);
		expect(stepForKey("ArrowUp", 2, 5)).toBe(3);
		expect(stepForKey("ArrowLeft", 2, 5)).toBe(1);
		expect(stepForKey("ArrowDown", 0, 5)).toBe(0);
		expect(stepForKey("ArrowRight", 4, 5)).toBe(4);
	});

	it("jumps to the ends with Home and End", () => {
		expect(stepForKey("Home", 3, 5)).toBe(0);
		expect(stepForKey("End", 1, 5)).toBe(4);
	});

	it("leaves every other key alone", () => {
		expect(stepForKey("Tab", 2, 5)).toBeNull();
		expect(stepForKey("a", 2, 5)).toBeNull();
	});
});
