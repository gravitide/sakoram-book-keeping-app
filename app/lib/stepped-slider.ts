// Geometry of SteppedSlider.vue: a slider with a fixed list of values, spaced
// evenly however far apart the values themselves are.
//
// The knob, the dots and the labels all take their position from stopPercent,
// measured on the same box, so a label is always centred under its stop.

/** Where a stop sits, 0–100 along the track. */
export function stopPercent(index: number, count: number): number {
	return count > 1 ? index / (count - 1) * 100 : 0;
}

/** The stop closest to a point `x` pixels along a track `width` pixels long. */
export function nearestStop(x: number, width: number, count: number): number {
	if (width <= 0) return 0;
	return Math.min(count - 1, Math.max(0, Math.round(x / width * (count - 1))));
}

/** The stop a key press moves to, or null for keys the slider doesn't use. */
export function stepForKey(key: string, index: number, count: number): number | null {
	switch (key) {
		case "ArrowRight":
		case "ArrowUp":
			return Math.min(count - 1, index + 1);
		case "ArrowLeft":
		case "ArrowDown":
			return Math.max(0, index - 1);
		case "Home":
			return 0;
		case "End":
			return count - 1;
		default:
			return null;
	}
}
