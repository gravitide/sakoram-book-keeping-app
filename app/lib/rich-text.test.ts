import { describe, expect, it } from "vitest";
import { isRichTextBlank, richTextToBlocks } from "./rich-text";

const doc = (content: unknown[]) => JSON.stringify({ type: "doc", content });

describe("richTextToBlocks", () => {
	it("returns an empty list for empty / nullish input", () => {
		expect(richTextToBlocks("")).toEqual([]);
		expect(richTextToBlocks(null)).toEqual([]);
		expect(richTextToBlocks(undefined)).toEqual([]);
	});

	it("normalises TipTap JSON via the letter-body block shape", () => {
		const json = doc([
			{ type: "paragraph", content: [{ type: "text", text: "Hello", marks: [{ type: "bold" }] }] }
		]);
		expect(richTextToBlocks(json)).toEqual([
			{ kind: "paragraph", runs: [{ text: "Hello", bold: true }] }
		]);
	});

	it("falls back to one paragraph per line for legacy plain text", () => {
		expect(richTextToBlocks("Line one\nLine two")).toEqual([
			{ kind: "paragraph", runs: [{ text: "Line one" }] },
			{ kind: "paragraph", runs: [{ text: "Line two" }] }
		]);
	});

	it("keeps blank lines as empty paragraphs", () => {
		expect(richTextToBlocks("A\n\nB")).toEqual([
			{ kind: "paragraph", runs: [{ text: "A" }] },
			{ kind: "paragraph", runs: [] },
			{ kind: "paragraph", runs: [{ text: "B" }] }
		]);
	});

	it("treats a `{`-leading non-ProseMirror string as plain text", () => {
		expect(richTextToBlocks("{not really json")).toEqual([
			{ kind: "paragraph", runs: [{ text: "{not really json" }] }
		]);
	});
});

describe("isRichTextBlank", () => {
	const doc = (...content: object[]) => JSON.stringify({ type: "doc", content });
	const p = (text?: string) => ({ type: "paragraph", ...(text === undefined ? {} : { content: [{ type: "text", text }] }) });

	it("treats a missing or empty value as blank", () => {
		for (const v of [null, undefined, "", "   \n"]) expect(isRichTextBlank(v)).toBe(true);
	});

	it("treats a document of empty paragraphs as blank", () => {
		expect(isRichTextBlank(doc(p(), p("  ")))).toBe(true);
	});

	it("finds text at any depth", () => {
		expect(isRichTextBlank(doc({ type: "bulletList", content: [{ type: "listItem", content: [p("Call first")] }] }))).toBe(false);
	});

	it("keeps a table, even one with empty cells", () => {
		expect(isRichTextBlank(doc({ type: "table", content: [] }))).toBe(false);
	});

	it("reads older plain-text values", () => {
		expect(isRichTextBlank("Net 30 days")).toBe(false);
		expect(isRichTextBlank("30")).toBe(false);
	});
});
